import { loadProfile } from "./data/loadProfile";
import { ProfileHeader } from "./components/ProfileHeader";
import { ProfileSummary } from "./components/ProfileSummary";

// MVP placeholder render — proves profile.json -> typed loader -> UI works
// end to end. Real layout/visual design land in Iteration 1; the split into
// ProfileHeader/ProfileSummary already keeps each piece single-responsibility
// and prop-driven so Iteration 1 can restyle them without touching data flow.
function App() {
  const profile = loadProfile();

  return (
    <main>
      <ProfileHeader name={profile.basics.name} title={profile.basics.title} />
      <ProfileSummary summary={profile.summary} />
    </main>
  );
}

export default App;
