export interface ProfileSummaryProps {
  summary: string;
}

// Single responsibility: render the summary paragraph only, independent of
// where the text came from (profile.json today, Iteration 2's CV parser
// later — this component doesn't need to know or change either way).
export function ProfileSummary({ summary }: ProfileSummaryProps) {
  return <p>{summary}</p>;
}
