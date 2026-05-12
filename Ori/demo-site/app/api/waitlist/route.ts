import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim() : "";

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email required" }, { status: 400 });
  }

  // Forward to getwaitlist.com if key is configured
  const apiKey = process.env.GETWAITLIST_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch("https://api.getwaitlist.com/api/v1/waiter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, api_key: apiKey }),
      });
      const data = await res.json();
      return NextResponse.json({ success: true, ...data });
    } catch {
      // Fall through to simple ack
    }
  }

  // No external service configured — log + ack
  console.log("[waitlist]", email);
  return NextResponse.json({ success: true, email });
}
