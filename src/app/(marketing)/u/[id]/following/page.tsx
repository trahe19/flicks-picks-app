import type { Metadata } from "next";
import { FollowListPage } from "@/components/profile/FollowListPage";

export const metadata: Metadata = { title: "Following" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FollowListPage id={id} which="following" />;
}
