// Payout scale (Per game)
const PAYOUTS = {
    1: { half: 2.50, final: 3.75 },   // Round 1
    2: { half: 6.25, final: 12.50 },  // Round 2
    3: { half: 18.75, final: 37.50 }, // Sweet 16
    4: { half: 31.25, final: 75.00 }, // Elite 8
    5: { half: 62.50, final: 125.00 },// Final 4
    6: { half: 250.00, final: 500.00 }// Final
};

export async function onRequestGet(context) {
    try {
        const url = new URL(context.request.url);

        // Fetch local JSON data using Cloudflare Pages ASSETS binding
        const [squaresRes, seedRankingsRes, teamMapRes] = await Promise.all([
            context.env.ASSETS.fetch(new URL('/data/squares.json', url)),
            context.env.ASSETS.fetch(new URL('/data/seed_rankings.json', url)),
            context.env.ASSETS.fetch(new URL('/data/team-map.json', url))
        ]);

        const squares = await squaresRes.json();
        const seedRankings = await seedRankingsRes.json();
        const teamMap = await teamMapRes.json();
        const normalize = (name) => {
            if (!name) return "";
            return teamMap[name] || name;
        };

        // Fetch bulk NCAA data for the entire tournament
        const hash = 'e5746c1f7317fbbb07928dee293eb92e7fa30cc349e5ed0c20e45fa94aacc22e';
        const ncaaUrl = `https://sdataprod.ncaa.com/?operationName=scores_bracket_web&variables=%7B%22seasonYear%22%3A2025%7D&extensions=%7B%22persistedQuery%22%3A%7B%22version%22%3A1%2C%22sha256Hash%22%3A%22${hash}%22%7D%7D`;
        
        const response = await fetch(ncaaUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Origin': 'https://www.ncaa.com',
                'Referer': 'https://www.ncaa.com/march-madness-live/scores'
            }
        });

        if (!response.ok) throw new Error(`NCAA API returned status ${response.status}`);
        
        const gqlData = await response.json();
        const allContests = gqlData?.data?.mmlContests || [];

        const results = [];
        const personalPayouts = {};

        allContests.forEach(contest => {
            const teams = contest.teams || [];
            if (teams.length < 2) return;
            
            // Round number mapping
            const roundLabel = (contest.round?.label || "").toUpperCase();
            let roundIndex = 0;
            if (roundLabel.includes("FIRST ROUND")) roundIndex = 1;
            else if (roundLabel.includes("SECOND ROUND")) roundIndex = 2;
            else if (roundLabel.includes("SWEET 16")) roundIndex = 3;
            else if (roundLabel.includes("ELITE EIGHT")) roundIndex = 4;
            else if (roundLabel.includes("FINAL FOUR")) roundIndex = 5;
            else if (roundLabel.includes("CHAMPIONSHIP")) roundIndex = 6;
            
            // Skip unrecognized rounds or First Four if not part of your pool
            if (roundIndex === 0) return;

            const t1 = teams[0];
            const t2 = teams[1];

            // Determine Higher Seed (lower seed number)
            let higher, lower;
            const seed1 = parseInt(t1.seed) || 16;
            const seed2 = parseInt(t2.seed) || 16;

            if (seed1 < seed2) {
                higher = t1; lower = t2;
            } else if (seed2 < seed1) {
                higher = t2; lower = t1;
            } else {
                // Tie-break: Committee Overall Ranking
                const r1 = seedRankings[normalize(t1.nameShort)] || 999;
                const r2 = seedRankings[normalize(t2.nameShort)] || 999;
                if (r1 < r2) {
                    higher = t1; lower = t2;
                } else {
                    higher = t2; lower = t1;
                }
            }

            // Extract scores
            const hScore = parseInt(higher.score) || 0;
            const lScore = parseInt(lower.score) || 0;
            
            // Winners
            const winningInfo = {
                game: `${higher.nameShort} (${higher.seed}) vs ${lower.nameShort} (${lower.seed})`,
                round: contest.round?.title || roundLabel,
                halfWinner: null,
                finalWinner: null,
                halfPayout: 0,
                finalPayout: 0,
                status: contest.status || ""
            };

            // HALFTIME Logic
            const periodScoresH = higher.periodScores || [];
            const periodScoresL = lower.periodScores || [];
            
            const firstHalfH = periodScoresH.find(p => p.period === "1st")?.score;
            const firstHalfL = periodScoresL.find(p => p.period === "1st")?.score;

            if (firstHalfH !== undefined && firstHalfL !== undefined) {
                const h1Digit = firstHalfH % 10;
                const l1Digit = firstHalfL % 10;
                const key = `${h1Digit}-${l1Digit}`;
                winningInfo.halfWinner = squares[key];
                winningInfo.halfPayout = PAYOUTS[roundIndex].half;
                winningInfo.halfScore = `${firstHalfH}-${firstHalfL}`;
            }

            // FINAL Logic
            if (contest.status === 'FINAL') {
                const hDigit = hScore % 10;
                const lDigit = lScore % 10;
                const key = `${hDigit}-${lDigit}`;
                winningInfo.finalWinner = squares[key];
                winningInfo.finalPayout = PAYOUTS[roundIndex].final;
                winningInfo.finalScore = `${hScore}-${lScore}`;
            }

            if (winningInfo.halfWinner || winningInfo.finalWinner) {
                results.push(winningInfo);
                
                if (winningInfo.halfWinner) {
                    personalPayouts[winningInfo.halfWinner] = (personalPayouts[winningInfo.halfWinner] || 0) + winningInfo.halfPayout;
                }
                if (winningInfo.finalWinner) {
                    personalPayouts[winningInfo.finalWinner] = (personalPayouts[winningInfo.finalWinner] || 0) + winningInfo.finalPayout;
                }
            }
        });

        const standings = Object.entries(personalPayouts)
            .map(([name, total]) => ({ name, total }))
            .sort((a, b) => b.total - a.total);

        return new Response(JSON.stringify({ standings, results, lastUpdated: new Date().toISOString() }), {
            status: 200,
            headers: { 
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            }
        });

    } catch (error) {
        console.error("Squares Tracker Error:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*"
            }
        });
    }
}
