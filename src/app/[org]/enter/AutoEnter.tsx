"use client";

import { useEffect, useTransition } from "react";
import { enterOrg } from "./actions";

export function AutoEnter({ slug, name }: { slug: string; name: string }) {
  const [, start] = useTransition();
  useEffect(() => start(() => enterOrg(slug)), [slug]);
  return <p style={{ padding: 24, textAlign: "center" }}>{name}(으)로 들어가는 중…</p>;
}
