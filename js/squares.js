let globalData = null;

async function fetchSquaresData() {
    const statusBadge = document.getElementById('last-updated');
    try {
        // If viewing locally via file://, use mock data
        if (window.location.protocol === 'file:') {
            console.log('Local file detected, using mock data...');
            globalData = getMockData();
            renderLeaderboard(globalData.standings);
            renderWinningGames(globalData.results);
            statusBadge.textContent = `Local Review (Mock Data)`;
            statusBadge.classList.replace('updating', 'updated');
            statusBadge.style.color = '#f59e0b';
            return;
        }

        const response = await fetch('/api/squares-tracker');
        if (!response.ok) throw new Error('API unreachable');
        const data = await response.json();

        if (data.error) throw new Error(data.error);
        globalData = data;

        renderLeaderboard(data.standings);
        renderWinningGames(data.results);

        const time = new Date(data.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        statusBadge.textContent = `Updated at ${time}`;
        statusBadge.classList.replace('updating', 'updated');
    } catch (error) {
        console.warn('Error fetching squares data (using mock):', error);
        globalData = getMockData();
        renderLeaderboard(globalData.standings);
        renderWinningGames(globalData.results);
        statusBadge.textContent = `Local Review (Mock Data)`;
        statusBadge.style.color = '#f59e0b';
    }
}

function getMockData() {
    return {
        standings: [
            { name: "Food Forward", total: 41.25 },
            { name: "David Krauss", total: 12.50 },
            { name: "Ryan Lawrence", total: 3.75 }
        ],
        results: [
            { 
                game: "UCLA (7) vs UCF (10)", 
                round: "First Round - East", 
                status: "FINAL",
                halfWinner: "Jen Haarman", 
                halfPayout: 2.50,
                halfScore: "33-29",
                finalWinner: "Food Forward", 
                finalPayout: 3.75,
                finalScore: "82-76"
            },
            {
                game: "Tennessee (6) vs Virginia (3)",
                round: "Second Round - Midwest",
                status: "FINAL",
                halfWinner: "David Krauss",
                halfPayout: 6.25,
                halfScore: "36-31",
                finalWinner: "David Krauss",
                finalPayout: 6.25,
                finalScore: "74-68"
            },
            {
                game: "Arizona State (11) vs Houston (2)",
                round: "Sweet 16 - West",
                status: "FINAL",
                halfScore: "28-34",
                finalWinner: "Food Forward",
                finalPayout: 37.50,
                finalScore: "72-66"
            },
            {
                game: "Kansas (1) vs Gonzaga (4)",
                round: "First Round - South",
                status: "FINAL",
                halfScore: "44-42",
                finalWinner: "Ryan Lawrence",
                finalPayout: 3.75,
                finalScore: "89-81"
            }
        ]
    };
}

function renderLeaderboard(standings) {
    const tableBody = document.getElementById('leaderboard-body');
    if (!standings || standings.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="3" class="text-center">No payouts yet today.</td></tr>';
        return;
    }
    tableBody.innerHTML = standings.map((item, index) => `
        <tr onclick="showBreakdown('${item.name}')">
            <td class="rank">#${index + 1}</td>
            <td class="manager-name">${item.name}</td>
            <td class="text-center points">$${item.total.toFixed(2)}</td>
        </tr>
    `).join('');
}

function showBreakdown(managerName) {
    if (!globalData) return;
    
    const modal = document.getElementById('breakdown-modal');
    const modalName = document.getElementById('modal-manager-name');
    const modalBody = document.getElementById('modal-body');
    
    modalName.textContent = `${managerName} - Payout Breakdown`;
    
    // Filter results for this manager
    const wins = [];
    globalData.results.forEach(game => {
        if (game.halfWinner === managerName) {
            wins.push({ game: game.game, round: game.round, type: '1st Half', score: game.halfScore, payout: game.halfPayout });
        }
        if (game.finalWinner === managerName) {
            wins.push({ game: game.game, round: game.round, type: 'Final', score: game.finalScore, payout: game.finalPayout });
        }
    });

    if (wins.length === 0) {
        modalBody.innerHTML = '<p style="text-align: center; color: var(--text-secondary);">No individual wins found.</p>';
    } else {
        modalBody.innerHTML = wins.map(win => `
            <div class="breakdown-item">
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <div>
                        <div style="font-weight: 600; font-size: 1.1rem;">${win.game}</div>
                        <div style="font-size: 0.85rem; color: var(--accent); margin-top: 0.15rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">
                            ${win.round}
                        </div>
                        <div style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 0.25rem;">
                            ${win.type} Match (${win.score})
                        </div>
                    </div>
                    <div class="pill ${win.type === 'Final' ? 'pill-final' : 'pill-half'}">
                        +$${win.payout.toFixed(2)}
                    </div>
                </div>
            </div>
        `).join('');
    }
    
    modal.style.display = 'flex';
}

function closeModal() {
    document.getElementById('breakdown-modal').style.display = 'none';
}

// Close modal on outside click
window.onclick = function(event) {
    const modal = document.getElementById('breakdown-modal');
    if (event.target == modal) {
        closeModal();
    }
}

function renderWinningGames(results) {
    const grid = document.getElementById('games-results');
    if (results.length === 0) {
        grid.innerHTML = '<p style="text-align: center; width: 100%; color: var(--text-secondary);">Waiting for scores...</p>';
        return;
    }
    grid.innerHTML = results.map(game => `
        <div class="roster-card glass game-card">
            <div class="roster-header">
                <h3>${game.game}</h3>
                <div class="status-badge">${game.status}</div>
            </div>
            <div class="game-info">
                <p style="font-size: 0.8rem; color: var(--text-secondary);">${game.round}</p>
                <div style="margin-top: 1rem;">
                    ${game.halfWinner ? `
                        <div class="team-item">
                            <span>1st Half (${game.halfScore})</span>
                            <span class="winner-tag">${game.halfWinner}</span>
                            <span class="pill pill-half">$${game.halfPayout.toFixed(2)}</span>
                        </div>
                    ` : ''}
                    ${game.finalWinner ? `
                        <div class="team-item">
                            <span>Final (${game.finalScore})</span>
                            <span class="winner-tag">${game.finalWinner}</span>
                            <span class="pill pill-final">$${game.finalPayout.toFixed(2)}</span>
                        </div>
                    ` : ''}
                </div>
            </div>
        </div>
    `).join('');
}

// Initial fetch
fetchSquaresData();

// Refresh every 2 minutes
setInterval(fetchSquaresData, 120000);
