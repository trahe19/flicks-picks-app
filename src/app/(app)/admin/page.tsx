import { redirect } from "next/navigation";

/** /admin opens the first admin tab (the layout already checks the user is an admin). */
export default function AdminIndex() {
  redirect("/admin/insights");
}
