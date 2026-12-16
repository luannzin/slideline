import { lazy, Suspense, useEffect, useState } from "react";
import { Dusk } from "@/components/dusk";
import { Button } from "@/components/ui/button";
import { parseInvite } from "@/lib/link";
import { Host } from "@/screens/host";

const RemoteScreen = lazy(() =>
  import("@/screens/remote").then((m) => ({ default: m.RemoteScreen })),
);

// One page: no fragment means you're presenting, a valid `#secret~host` means you're the remote.
export function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);

  if (hash.length <= 1) return <Host />;
  const invite = parseInvite(hash);
  if (invite) {
    return (
      <Suspense>
        <RemoteScreen key={hash} invite={invite} />
      </Suspense>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 p-6">
      <Dusk className="art-edge aspect-video w-full rounded-2xl" />
      <p className="text-pretty text-muted-foreground">
        This link is incomplete. Scan the code on the presenting screen again.
      </p>
      <div>
        <Button variant="outline" onClick={() => (location.hash = "")}>
          Present something instead
        </Button>
      </div>
    </main>
  );
}
