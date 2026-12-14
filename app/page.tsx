// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/dashboard");
}
