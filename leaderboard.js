import {
    collection,
    getDocs,
    limit,
    orderBy,
    query
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./firebase-config.js";

const message = document.getElementById("leaderboardMessage");
const rows = document.getElementById("leaderboardRows");

function addCell(row, text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    row.append(cell);
}

try {
    const leaderboardQuery = query(collection(db, "users"), orderBy("spins", "desc"), limit(100));
    const snapshot = await getDocs(leaderboardQuery);

    snapshot.docs.forEach((profile, index) => {
        const data = profile.data();
        const row = document.createElement("tr");
        const name = typeof data.username === "string" && data.username.length > 0
            ? data.username
            : `user_${profile.id.slice(-10)}`;
        addCell(row, `#${index + 1}`);
        addCell(row, name);
        addCell(row, String(Number.isSafeInteger(data.spins) && data.spins >= 0 ? data.spins : 0));
        rows.append(row);
    });

    message.textContent = snapshot.empty ? "No players yet. Sign in and start spinning!" : "Top 100 players";
} catch (error) {
    console.error("Could not load leaderboard:", error);
    message.textContent = error?.code?.includes("permission-denied")
        ? "The leaderboard is not available yet. Publish the updated firestore.rules file in Firebase."
        : "Could not load the leaderboard. Check your connection and try again.";
}
