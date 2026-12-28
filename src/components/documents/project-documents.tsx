"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { DocumentsHome } from "./home";

/** The documents of one project, among its other pages. */
export function ProjectDocuments() {
  const { id } = useParams<{ id: string }>();
  return <React.Suspense><DocumentsHome of={id} /></React.Suspense>;
}
