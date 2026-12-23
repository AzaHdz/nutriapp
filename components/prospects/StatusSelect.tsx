"use client";

import { useTransition } from "react";
import type { ProspectStatus } from "@prisma/client";
import { setProspectStatus } from "@/app/actions/prospects";
import { Select } from "@/components/ui/Input";

/** Saves as soon as another status is picked. Labels come as a prop so the
 *  client bundle doesn't pull in the form validation. */
export function StatusSelect({
  prospectId,
  name,
  status,
  labels,
}: {
  prospectId: string;
  name: string;
  status: ProspectStatus;
  labels: Record<ProspectStatus, string>;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Select
      key={status}
      aria-label={`Estado de ${name}`}
      defaultValue={status}
      disabled={pending}
      className="h-9 py-1 text-[13px]"
      onChange={(e) => {
        const data = new FormData();
        data.set("prospectId", prospectId);
        data.set("status", e.target.value);
        startTransition(() => setProspectStatus(data));
      }}
    >
      {Object.entries(labels).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </Select>
  );
}
