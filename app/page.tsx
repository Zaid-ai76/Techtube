import TechTubeApp from "@/components/TechTubeApp";
import { AuthProvider } from "@/components/AuthProvider";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";

export default function HomePage() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <TechTubeApp />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
