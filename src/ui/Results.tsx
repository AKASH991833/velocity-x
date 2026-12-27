import type { RaceResult } from '../game/game';
import { formatTime } from '../game/race';

interface Props {
  results: RaceResult[];
  onRestart: () => void;
  onMenu: () => void;
}

export default function Results({ results, onRestart, onMenu }: Props) {
  const player = results.find((r) => r.isPlayer);
  const winner = results[0];
  const headline = player && winner && player.position === 1 ? 'VICTORY' : player ? `FINISHED P${player.position}` : 'RACE OVER';

  return (
    <div className="overlay results-overlay">
      <div className="panel results">
        <div className="results-head">
          <h2>{headline}</h2>
          <div className="results-sub">GT CIRCUIT · 3 LAPS</div>
        </div>
        <table className="results-table">
          <thead>
            <tr>
              <th>POS</th>
              <th>DRIVER</th>
              <th>BEST LAP</th>
              <th>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.name} className={r.isPlayer ? 'me' : ''}>
                <td>{r.position}</td>
                <td>{r.name}</td>
                <td>{formatTime(r.bestLap)}</td>
                <td>{r.totalTime ? formatTime(r.totalTime) : 'RUNNING'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {player && player.laps.length > 0 && (
          <div className="lap-list">
            {player.laps.map((l, i) => (
              <span key={i}>
                L{i + 1} {formatTime(l)}
              </span>
            ))}
          </div>
        )}
        <div className="results-buttons">
          <button className="btn primary" onClick={onRestart}>
            RACE AGAIN
          </button>
          <button className="btn ghost" onClick={onMenu}>
            MENU
          </button>
        </div>
      </div>
    </div>
  );
}
