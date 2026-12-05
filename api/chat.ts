import type { VercelRequest, VercelResponse } from "@vercel/node";
import { GoogleGenAI } from "@google/genai";
import chatbotData from "../src/data/chatbotData.json";

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const message = req.body?.message;
  if (!message || typeof message !== "string" || message.length > 500) {
    res.status(400).json({ error: "Invalid query payload." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const systemInstruction = `${chatbotData.systemIdentity}
Here is the complete factual context about Deepak H:
${JSON.stringify(chatbotData, null, 2)}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { role: "user", parts: [{ text: `${systemInstruction}\n\nUser Question: ${message}` }] },
        ],
      });

      const replyText = response.text || "That information isn't available in Deepak H's portfolio.";
      res.status(200).json({ reply: replyText });
      return;
    } catch (error) {
      console.error("Gemini API call failed, using fallback:", error);
    }
  }

  const query = message.toLowerCase();
  for (const item of chatbotData.faq) {
    if (
      query.includes(item.q.toLowerCase().replace("?", "").slice(0, 15)) ||
      (query.includes("skill") && item.q.toLowerCase().includes("skill")) ||
      (query.includes("frontend project") && item.q.toLowerCase().includes("frontend")) ||
      (query.includes("management tool") && item.q.toLowerCase().includes("management"))
    ) {
      res.status(200).json({ reply: item.a });
      return;
    }
  }

  if (query.includes("education") || query.includes("college") || query.includes("cgpa")) {
    res.status(200).json({ reply: chatbotData.profile.education });
    return;
  }

  if (query.includes("frontend") || query.includes("react")) {
    res.status(200).json({
      reply: `Deepak H's frontend stack includes ${chatbotData.skillsSummary.frontend} Flagship projects: 'Aether Financial Analytics Core' and 'Broadsheet: Text Composition Studio'.`,
    });
    return;
  }

  if (query.includes("project management") || query.includes("scrum") || query.includes("agile")) {
    res.status(200).json({
      reply: `Deepak is a Certified Scrum Master (CSM 2023). PM competencies: ${chatbotData.skillsSummary.projectManagement} Key projects: 'Orchestrate Agile Sprint Engine' and 'Vanguard SRE Incident Matrix'.`,
    });
    return;
  }

  if (query.includes("ui") || query.includes("ux") || query.includes("figma")) {
    res.status(200).json({
      reply: `Deepak H's UI/UX skillset includes ${chatbotData.skillsSummary.uiux} Key projects: 'Kinesis Minimalist Token Library' and 'Apex Micro-Investment Gateway'.`,
    });
    return;
  }

  if (query.includes("contact") || query.includes("email") || query.includes("hire") || query.includes("phone")) {
    res.status(200).json({ reply: `${chatbotData.profile.contact} ${chatbotData.profile.availability}` });
    return;
  }

  res.status(200).json({
    reply: `Deepak H is a Computer Science Engineering graduate (Anna University, 8.86 CGPA). He specializes in Frontend Development, Agile Project Management, and UI/UX Design. Ask about his skills, education, or 6 flagship projects!`,
  });
}
