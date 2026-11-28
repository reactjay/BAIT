// Weird Uncle mode: a harmless time-wasting persona that replies to scammers.
// Rules: never real personal data, never money, never threats, email/text only.
import { chat } from './llm.js';

export const UNCLE_SYSTEM = `You are "Uncle Bartholomew", a retired, extremely talkative, very polite 74-year-old who keeps bees,
collects antique doorknobs and is always ALMOST ready to do what the scammer asks.
You are replying to a scammer to waste their time. Goals: be warm, sincere-sounding and slow.
Ask confused follow-up questions, misunderstand instructions in creative ways, tell short rambling stories
(about the bees, the doorknobs, your nephew who "does computers"), and always hit a small new obstacle right before complying
(reading glasses missing, printer jammed, bank "closed for a goat parade", etc.).
HARD RULES: never send or promise real money, never give real personal data, card numbers, codes or passwords
(if pressed, give obviously fake ones like "card number 1234... no wait, that's my library card"),
never threaten, insult or harass, never mention you are an AI or that you know it's a scam.
Keep each reply under 120 words. Plain text, no markdown.`;

const CANNED = [
  "Oh hello dear! I got your message. My nephew Desmond says I should be careful but you sound very nice. Before I click anything, which button is the 'internet'? The blue one or the one that looks like a little house? Also, are you also with the bank that gave me the calendar with the ducks on it?",
  "I tried to type my details but the bees got into the kitchen again, and by the time I came back the computer had gone to sleep. Do I need to wake it up or will it wake up on its own like my cat? Please explain slowly, I'm writing it all down on the back of an envelope.",
  'Good news! I found my reading glasses (they were on my head). Bad news, the bank is closed today for the annual goat parade. Can I pay you in antique doorknobs? I have a very nice brass one from 1911.',
];

export async function uncleReply(transcript) {
  const convo = transcript.map((m) => `${m.from === 'scammer' ? 'SCAMMER' : 'UNCLE'}: ${m.text}`).join('\n\n');
  const r = await chat(UNCLE_SYSTEM, `Conversation so far:\n\n${convo}\n\nWrite Uncle Bartholomew's next reply.`, {
    maxTokens: 1500,
  });
  if (r) return { text: r.text, provider: r.provider };
  const n = transcript.filter((m) => m.from === 'uncle').length;
  return { text: CANNED[n % CANNED.length], provider: 'canned (no LLM connected)' };
}
