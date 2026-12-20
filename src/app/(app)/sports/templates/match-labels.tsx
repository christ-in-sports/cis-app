export function MatchLabels({ courts, labels }: {
  courts: readonly string[];
  labels?: readonly string[];
}) {
  return courts.map((court, index) => {
    const label = labels?.[index];
    if (!label) return null;
    return <div key={index} className="break-words">
      {courts.length > 1 && <span className="font-normal">{court || `Area ${index + 1}`} · </span>}
      {label}
    </div>;
  });
}
