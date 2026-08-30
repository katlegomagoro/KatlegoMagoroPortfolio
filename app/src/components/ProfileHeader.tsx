export interface ProfileHeaderProps {
  name: string;
  title: string;
}

// Single responsibility: render identity only. Takes data as props rather
// than loading it itself, so it stays testable in isolation and reusable
// once Iteration 1 lays out a real header/hero section.
export function ProfileHeader({ name, title }: ProfileHeaderProps) {
  return (
    <header>
      <h1>{name}</h1>
      <p>{title}</p>
    </header>
  );
}
