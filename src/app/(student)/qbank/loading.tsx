import { StethoscopeLoader } from "@/components/stethoscope-loader";

export default function Loading() {
  return <StethoscopeLoader />;
}

/*
import { StethoscopeLoader } from "@/components/stethoscope-loader";

export default function QBankLoading() {
  return <StethoscopeLoader fullscreen />;
}

export default function QBankLoading() {
  return (
    <div className="qb-wrap" aria-busy="true" aria-label="Loading">
      <div className="skeleton" style={{ height: "2rem", width: "45%" }} />
      <div className="qb-stat-grid">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton" style={{ height: "5.5rem" }} />
        ))}
      </div>
      <div className="skeleton" style={{ height: "10rem" }} />
    </div>
  );
}*/