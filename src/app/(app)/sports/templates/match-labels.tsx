import { FULL_COURT } from '@/lib/season-template';

export function MatchLabels({ courts, labels, fullCourt }: {
  courts: readonly string[];
  labels?: readonly string[];
  fullCourt?: boolean;
}) {
  return courts.map((court, index) => {
    const label = labels?.[index];
    if (!label) return null;
    return <div key={index} className="break-words">
      {(fullCourt || courts.length > 1) && <span className="font-normal">{fullCourt ? FULL_COURT : court || `Area ${index + 1}`} · </span>}
      {label}
    </div>;
  });
}
