import {
    doc,
    getDoc,
    runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,20}$/;

export function isValidUsername(username) {
    return USERNAME_PATTERN.test(username);
}

export async function checkUsernameFilter(username) {
    if (!isValidUsername(username)) {
        throw usernameError("invalid", "Use 3–20 letters, numbers, underscores, or hyphens.");
    }

    const url = new URL("https://www.purgomalum.com/service/containsprofanity");
    url.searchParams.set("text", username);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
        const response = await fetch(url, {
            method: "GET",
            mode: "cors",
            credentials: "omit",
            cache: "no-store",
            signal: controller.signal
        });
        if (!response.ok) throw new Error("Filter request failed.");

        const result = (await response.text()).trim().toLowerCase();
        if (result === "true") {
            throw usernameError("inappropriate", "Please choose a different username.");
        }
        if (result !== "false") throw new Error("The filter returned an unexpected response.");
    } catch (error) {
        if (error?.code === "username/inappropriate") throw error;
        throw usernameError("filter-unavailable", "The username filter is unavailable. Please try again in a moment.");
    } finally {
        clearTimeout(timeout);
    }
}

export async function saveUsername(db, user, username, { checkFilter = true } = {}) {
    if (!isValidUsername(username)) {
        throw usernameError("invalid", "Use 3–20 letters, numbers, underscores, or hyphens.");
    }
    if (checkFilter) await checkUsernameFilter(username);

    const lowerName = username.toLowerCase();
    const profileRef = doc(db, "users", user.uid);
    const newClaimRef = doc(db, "usernames", lowerName);

    return runTransaction(db, async transaction => {
        const profileSnapshot = await transaction.get(profileRef);
        const claimSnapshot = await transaction.get(newClaimRef);
        const previousLowerName = profileSnapshot.data()?.usernameLower;
        const oldClaimRef = previousLowerName && previousLowerName !== lowerName
            ? doc(db, "usernames", previousLowerName)
            : null;
        const oldClaimSnapshot = oldClaimRef ? await transaction.get(oldClaimRef) : null;

        if (claimSnapshot.exists() && claimSnapshot.data().uid !== user.uid) {
            throw usernameError("taken", "That username is already taken. Choose another one.");
        }

        const savedSpins = profileSnapshot.data()?.spins;
        const spins = Number.isSafeInteger(savedSpins) && savedSpins >= 0 ? savedSpins : 0;

        transaction.set(profileRef, {
            username,
            usernameLower: lowerName,
            spins
        });
        if (!claimSnapshot.exists()) {
            transaction.set(newClaimRef, { uid: user.uid });
        }
        if (oldClaimRef && oldClaimSnapshot?.exists() && oldClaimSnapshot.data().uid === user.uid) {
            transaction.delete(oldClaimRef);
        }

        return { username, usernameLower: lowerName, spins };
    });
}

export async function ensureUsername(db, user) {
    const profileSnapshot = await getDoc(doc(db, "users", user.uid));
    const currentUsername = profileSnapshot.data()?.username;

    if (isValidUsername(currentUsername)) {
        try {
            return await saveUsername(db, user, currentUsername, { checkFilter: false });
        } catch (error) {
            if (error?.code !== "username/taken") throw error;
        }
    }

    const uidPart = user.uid.replace(/[^A-Za-z0-9_-]/g, "").slice(-13);
    const candidates = [`user_${uidPart}`, `player_${uidPart.slice(-12)}`, `member_${uidPart.slice(-11)}`];
    let lastError;

    for (const candidate of candidates) {
        try {
            return await saveUsername(db, user, candidate, { checkFilter: false });
        } catch (error) {
            lastError = error;
            if (error?.code !== "username/taken") throw error;
        }
    }

    throw lastError ?? new Error("Could not set a username for this account.");
}

function usernameError(kind, message) {
    const error = new Error(message);
    error.code = `username/${kind}`;
    return error;
}
