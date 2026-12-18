import { FileCode2 } from "lucide-react";

export function DiffViewer({ diff }: { diff: string }) {
  const lines = diff.split("\n");
  const additions = lines.filter((line) => line.startsWith("+") && !line.startsWith("+++")).length;
  const deletions = lines.filter((line) => line.startsWith("-") && !line.startsWith("---")).length;
  return (
    <section className="diff-panel" aria-label="Unified diff">
      <div className="diff-head">
        <span className="diff-head-title"><FileCode2 size={15} /> Unified diff</span>
        <span className="diff-stats">
          <span className="diff-stat-add">+{additions} additions</span>
          <span className="diff-stat-del">-{deletions} deletions</span>
        </span>
      </div>
      <pre>
        {lines.map((line, index) => (
          <code
            className={
              line.startsWith("+") && !line.startsWith("+++")
                ? "diff-add"
                : line.startsWith("-") && !line.startsWith("---")
                  ? "diff-del"
                  : line.startsWith("@@")
                    ? "diff-hunk"
                    : ""
            }
            key={`${index}-${line}`}
          >
            <span>{index + 1}</span>
            {line || " "}
          </code>
        ))}
      </pre>
    </section>
  );
}
