import { AppShell } from "@/components/layout/AppShell";
import { HealthStatus } from "@/features/health/HealthStatus";

export default function App() {
  return (
    <AppShell>
      <HealthStatus />
    </AppShell>
  );
}
