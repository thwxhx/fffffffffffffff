"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { AssignmentForm } from "./assignment-form";
import { useCrData } from "./cr-data";

export function EditAssignment({ id }: { id: string }) {
  const existing = useCrData().assignments.find((a) => a.id === id);
  if (!existing)
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-[18px] font-semibold">Assignment not found</h1>
        <Link href="/cr/assignments" className={buttonClass("secondary", "md", "mt-5")}>Back to assignments</Link>
      </div>
    );
  return <AssignmentForm existing={existing} />;
}
