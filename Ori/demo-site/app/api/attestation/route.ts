import { NextResponse } from "next/server";
import { DEMO_ADDRESSES } from "@/app/lib/demo";

export async function GET() {
  return NextResponse.json(DEMO_ADDRESSES);
}
