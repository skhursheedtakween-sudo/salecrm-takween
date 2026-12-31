import { useExport } from "@/api/endpoints3";
import type { ExportKind } from "@/api/contract3";
import { useToast } from "./Toast";

/** "Export Excel" button: asks the API for the rows, then saves an .xlsx file. */
export function ExportButton({ kind, params, label = "Export Excel", className = "btn btn-alt" }: { kind: ExportKind; params?: Record<string, string>; label?: string; className?: string }) {
  const ex = useExport();
  const toast = useToast();
  return (
    <button
      className={className}
      disabled={ex.isPending}
      onClick={() => ex.mutate({ kind, params }, { onSuccess: (f) => toast("Excel file ready: " + f), onError: (e) => toast("Export failed: " + e.message) })}
    >
      {ex.isPending ? "Preparing…" : label}
    </button>
  );
}
