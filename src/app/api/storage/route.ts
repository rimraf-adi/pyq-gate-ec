import { NextResponse } from "next/server";
import { getStorageInfo } from "@/lib/profiles";

export async function GET() {
  return NextResponse.json(getStorageInfo());
}
