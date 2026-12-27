import type { SubjectId } from "@/site/site";

export type PatternExample = { name: string; subject: SubjectId; task: string; student: string; reply: string };

/**
 * One short example of each Teaching Pattern for visitors. They are written for
 * the front page only. Never copy a lesson, a question or an answer key here.
 * The names match the Teaching Patterns that lessons can use (tested).
 */
export const patternExamples: PatternExample[] = [
  { name: "What is false", subject: "biology", task: "“If it moves, it must be alive.”", student: "A river moves all day, but it isn’t alive. It has no cells, and it doesn’t reproduce.", reply: "Good example. Now find something alive that hardly seems to move." },
  { name: "Look at it closely", subject: "chemistry", task: "Look at a slice of bread. What do you notice?", student: "It’s full of holes, and no two are the same size. The crust is darker and has hardly any.", reply: "You described it before you explained it. Now, what could have made the holes?" },
  { name: "Compare and contrast", subject: "chemistry", task: "Sugar and table salt", student: "Both are white crystals that dissolve in water. In a hot pan the sugar melts and turns brown, but the salt stays white.", reply: "You tested both in the same way. What else could you compare, without tasting them?" },
  { name: "Explain it to someone", subject: "mathematics", task: "Explain a quarter to a seven-year-old.", student: "Cut a pizza into four equal slices and eat one. You ate one out of four. That’s a quarter.", reply: "I like that you said “equal”. What if the slices weren’t?" },
  { name: "Make a problem", subject: "mathematics", task: "Write a problem about percentages.", student: "A bike costs 100. The price goes up 10%, then down 10%. Is it 100 again? No. It goes to 110, then to 99.", reply: "That one catches a lot of people. Why doesn’t it come back to 100?" },
  { name: "Prove it right or wrong", subject: "mathematics", task: "“A bigger number always has more factors.”", student: "For: 12 has more factors than 4. Against: 13 is bigger than 12, but only 1 and 13 divide it. So it’s wrong.", reply: "One good example against it is enough. Can you find another?" },
  { name: "Sequence it", subject: "mathematics", task: "What comes first in 2 + 3 × 4²?", student: "The square comes first, so 16. Then 3 × 16 is 48. Add 2 and I get 50.", reply: "That’s the right order. What changes if you put brackets around 2 + 3?" },
  { name: "Learn the words first", subject: "chemistry", task: "Use “dissolve” in a sentence of your own.", student: "The sugar dissolved in my tea. I couldn’t see it any more, but I could still taste it.", reply: "Your sentence shows what the word means. How is dissolving different from melting?" },
  { name: "Repeat after me", subject: "biology", task: "Say it aloud: photosynthesis", student: "FOH-toh-SIN-thuh-sis. “Photo” means light, and “synthesis” means putting together.", reply: "Clear, and you know what the parts mean. Now say it in a sentence about a leaf." },
  { name: "Talking heads", subject: "chemistry", task: "A customer asks a baker, “Why does bread rise?”", student: "“Yeast feeds on sugar and gives off a gas. The dough traps the gas and puffs up.”", reply: "I could picture that. Next time, tell the customer which gas it is." },
  { name: "A walk through", subject: "biology", task: "How does water get from the soil to a leaf?", student: "The roots take it in. It travels up thin tubes in the stem. Most of it leaves the leaf as vapour.", reply: "You have the main steps. Ready to find out what pulls the water up?" },
  { name: "Concept associations", subject: "mathematics", task: "Which belong together: 4, 9, 15, 16, 20?", student: "4, 9 and 16 are each a number times itself. 15 and 20 don’t fit, but both are in the five times table.", reply: "You gave a reason for both groups. Which square number would fit in both?" },
  { name: "Good judgement", subject: "chemistry", task: "You find a bottle with no label under the sink.", student: "I’d leave it closed and tell an adult. I can’t know what’s in it, or what it might react with.", reply: "A safe choice with a clear reason. What should the label have told you?" },
  { name: "Break it into parts", subject: "chemistry", task: "Does tea cool faster in a wide cup?", student: "1. Find a wide cup and a tall one. 2. Pour the same amount of hot tea into each. 3. Measure both every two minutes.", reply: "Good parts. Which of them keeps the test fair?" },
  { name: "Perform and report", subject: "biology", task: "Show a friend how to find your pulse.", student: "I put two fingers on my wrist, below the thumb. I counted 36 beats in 30 seconds, so 72 a minute.", reply: "I saw you use your fingers and not your thumb. Do you know why that matters?" },
];
