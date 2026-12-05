import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";

const ContactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(100),
  subject: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(2500),
  honeypot: z.string().optional(),
});

const ContactEmailConfigSchema = z.object({
  apiKey: z.string().min(1),
  to: z.string().email(),
  from: z.string().trim().min(1),
});

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const parsed = ContactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check your details and make sure all fields are filled in correctly.",
    });
    return;
  }

  const { name, email, subject, message, honeypot } = parsed.data;
  if (honeypot) {
    res.status(200).json({ success: true, message: "Transmission received." });
    return;
  }

  const configResult = ContactEmailConfigSchema.safeParse({
    apiKey: process.env.RESEND_API_KEY,
    to: process.env.CONTACT_TO_EMAIL,
    from: process.env.CONTACT_FROM_EMAIL,
  });
  if (!configResult.success) {
    const invalidConfig = configResult.error.issues.map((issue) => issue.path[0]);
    console.error("Contact email configuration is missing or invalid:", invalidConfig);
    res.status(503).json({
      error:
        "Email delivery is not configured. Set RESEND_API_KEY, CONTACT_TO_EMAIL, and CONTACT_FROM_EMAIL in the Vercel environment.",
    });
    return;
  }

  const { apiKey, to, from } = configResult.data;
  try {
    const sentAt = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZoneName: "short",
    }).format(new Date());

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to,
        reply_to: email,
        subject: `[Portfolio Inquiry] ${subject} — ${name}`,
        text: [
          `Name: ${name}`,
          `Email: ${email}`,
          `Subject: ${subject}`,
          `Date/Time: ${sentAt}`,
          "",
          "Message:",
          message,
        ].join("\n"),
      }),
    });

    if (!emailResponse.ok) {
      const providerErrorBody = await emailResponse.text();
      let providerErrorMessage =
        providerErrorBody || emailResponse.statusText || "No error message provided";
      try {
        const providerError: unknown = JSON.parse(providerErrorBody);
        if (
          typeof providerError === "object" &&
          providerError !== null &&
          "message" in providerError &&
          typeof providerError.message === "string"
        ) {
          providerErrorMessage = providerError.message;
        }
      } catch {
        // Keep the response text when Resend does not return JSON.
      }

      providerErrorMessage = providerErrorMessage.split(apiKey).join("[REDACTED]");
      console.error("Resend delivery failed:", {
        status: emailResponse.status,
        message: providerErrorMessage,
      });
      res.status(502).json({
        error: "Your message could not be sent. Please try again in a moment or email me directly.",
      });
      return;
    }

    const providerResult: unknown = await emailResponse.json();
    const messageId =
      typeof providerResult === "object" &&
      providerResult !== null &&
      "id" in providerResult &&
      typeof providerResult.id === "string"
        ? providerResult.id
        : "message ID unavailable";
    console.info("Contact email accepted by Resend:", messageId);
    res.status(200).json({
      success: true,
      message: "Thanks for reaching out! Your message has been sent, and I’ll get back to you soon.",
    });
  } catch {
    console.error("Error processing contact form.");
    res.status(500).json({
      error: "Something went wrong while sending your message. Please try again.",
    });
  }
}
