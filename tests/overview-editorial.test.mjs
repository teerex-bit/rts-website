import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const root = new URL('../', import.meta.url);
const edits = [
  [
    "public/formation/index.html",
    "Who I could count on.",
    "Who to count on."
  ],
  [
    "public/formation/index.html",
    "YOU MAY RESPOND BY...",
    "HOW YOU MIGHT RESPOND"
  ],
  [
    "public/formation/index.html",
    "What you experience and come to believe shapes what you expect, want, fear, and do.",
    "Your experiences and beliefs shape what you expect, want, fear, and do."
  ],
  [
    "public/formation/index.html",
    "What has been forming you -<br>",
    "What has been forming you —<br>"
  ],
  [
    "public/formation/index.html",
    "The four movements give formation a way forward.",
    "These four movements help us learn to live with God."
  ],
  [
    "public/formation/index.html",
    "Catch yourself responding in ways you didn't even realize you had learned. Notice what's happening before trying to change it.",
    "Recognize the responses you've learned without realizing it before trying to change them."
  ],
  [
    "public/formation/index.html",
    "These next pages of the Formation Journey give you the overview without unpacking every detail.",
    "The following pages introduce the Formation Journey."
  ],
  [
    "public/awaken/lesson-1/index.html",
    "Before you've decided what to do, you may feel your stomach tighten, your thoughts race, or the urge to speak up.",
    "Before you've decided what to do, your stomach may tighten, your thoughts may race, or you may feel the urge to speak up."
  ],
  [
    "public/awaken/lesson-1/index.html",
    "See if the same things keep happening. What makes you defensive, what do you avoid, and when do you feel you have to take charge?",
    "See if the same things keep happening. What makes you defensive? What do you avoid? When do you feel you have to take charge?"
  ],
  [
    "public/awaken/lesson-2/index.html",
    "It may help to notice what you expected would happen, too.",
    "It may also help to notice what you expected to happen."
  ],
  [
    "public/awaken/lesson-2/index.html",
    "You don't have to have all the answers.",
    "You don't need all the answers."
  ],
  [
    "public/awaken/lesson-2/index.html",
    "NOTICE THE REPEAT",
    "NOTICE THE PATTERN"
  ],
  [
    "public/awaken/lesson-2/index.html",
    "Over time, you may notice the same things happening again.",
    "Over time, you may begin to recognize a pattern."
  ],
  [
    "public/see-clearly/index.html",
    "Begin with a situation you recognize, and consider what it may show you about the way you see yourself.",
    "Think of a familiar situation and consider what it may show you about the way you see yourself."
  ],
  [
    "public/see-clearly/part-1/index.html",
    "Things we learned along the way can begin to feel like facts about who we are.",
    "Things you've learned along the way can begin to feel like facts about who you are."
  ],
  [
    "public/see-clearly/lesson-2/index.html",
    "Many of us relate to what we've come to believe about God, not just to who He really is.",
    "Without realizing it, we may respond to the picture we've formed of God rather than to God as He truly is."
  ],
  [
    "public/see-clearly/integration/index.html",
    "Now we begin to Become.",
    "Bring what you see into everyday life."
  ],
  [
    "public/become/index.html",
    "Become is where what you know begins to become the way you actually live with God.",
    "Become is about learning to live with God in light of what you know is true."
  ],
  [
    "public/become/live-with-god/index.html",
    "You can still make decisions and take responsibility without insisting you know how things must turn out.",
    "You can make decisions and take responsibility without insisting that things turn out a certain way."
  ],
  [
    "public/become/live-with-god/index.html",
    "Continue to the Pause",
    "See How Practice Changes You"
  ],
  [
    "public/become/practice-forms-the-person/index.html",
    "Your responses can become different.",
    "Your responses can change."
  ],
  [
    "public/become/practice-forms-the-person/index.html",
    "As you return to Him, patience, trust, and love can become more natural than hurry, control, or protecting yourself.",
    "As you return to Him, you may find yourself responding with patience, trust, and love rather than hurrying, taking control, or protecting yourself."
  ],
  [
    "public/become/practice-forms-the-person/index.html",
    "Each choice you make with God helps you choose what is good, even when another response feels easier.",
    "As you make choices with God, choosing what is good can become easier, even when old habits pull you in a different direction."
  ],
  [
    "public/become/whole-person/index.html",
    "feel your body tense when something goes wrong.",
    "feel your body tense up when something goes wrong."
  ],
  [
    "public/become/whole-person/index.html",
    "Life with God reaches more than your thoughts.",
    "Living with God affects your whole person."
  ],
  [
    "public/become/fruit/index.html",
    "Waiting doesn't have to make you feel that everything needs to happen right now.",
    "You can wait without feeling that everything has to happen right now."
  ],
  [
    "public/join/index.html",
    "Love, peace, patience, and the freedom you're discovering can become ways He works through you, rather than achievements to keep for yourself.",
    "God can work through the love, peace, patience, and freedom you're discovering. They're not achievements to keep for yourself."
  ],
  [
    "public/join/useful/index.html",
    "What you offer may be something you love doing or something you've received from Him through your own life.",
    "What you offer can come from something you love doing or from what God has given you through your own experiences."
  ],
  [
    "public/join/useful/index.html",
    "Return to the Formation Journey <span",
    "Return Home <span"
  ],
  [
    "public/index.html",
    "Your experiences, culture, relationships, fears, desires, and beliefs—even what you’ve been told about God—shape the way you see the world.",
    "Your experiences, relationships, culture, and even what you’ve been told about God shape how you see yourself and the world."
  ],
  [
    "public/index.html",
    "Reforming the Soul is about learning to see clearly, live with God daily, become like Him, and join Him in what He’s doing.",
    "Reforming the Soul helps you notice what has shaped you and see yourself and God more clearly. As you learn to live with Him, you become more like Jesus and join Him in what He’s already doing."
  ],
  [
    "public/index.html",
    "Growth happens in a sequence.",
    "Formation is a lifelong journey."
  ],
  [
    "public/index.html",
    "Become aware of what has shaped you.",
    "Notice what is happening."
  ],
  [
    "public/index.html",
    "Discover the influences, assumptions, and patterns that have formed the way you see, think, and respond.",
    "Notice how you respond to life and what may be driving those responses."
  ],
  [
    "public/index.html",
    "Learn to see differently.",
    "Test what feels true."
  ],
  [
    "public/index.html",
    "Examine truth. Separate assumptions from reality. See God as He truly is.",
    "Consider what you’ve come to believe about yourself and God. Look at Jesus to see the Father."
  ],
  [
    "public/index.html",
    "Allow His life to transform yours.",
    "Learn to live with God."
  ],
  [
    "public/index.html",
    "His life changes you from the inside out—your character, desires, and perspective.",
    "As you live with Him, your choices, body, relationships, and soul begin to change."
  ],
  [
    "public/index.html",
    "Recognize His work and respond to His invitation.",
    "Notice where God is already at work and how you can take part as the person He made you to be."
  ],
  [
    "public/index.html",
    "Explore the journey of noticing what has formed you and learning to participate with God in who you are becoming.",
    "Discover what has shaped you, learn to see clearly, and live with God in your everyday life."
  ],
  [
    "public/index.html",
    "<p>A journey of formation</p>",
    "<p>The four movements</p>"
  ],
  [
    "public/formation/index.html",
    "Bring truth into the whole person.",
    "Learn to live with God."
  ],
  [
    "public/formation/index.html",
    "Learn to live with God in your everyday life. As you do, your choices, body, relationships, and soul begin to change.",
    "As you live with God in your everyday life, your choices, body, relationships, and soul begin to change."
  ],
  [
    "public/see-clearly/integration/index.html",
    "What you've discovered about yourself and God can begin to change what you trust and how you choose.",
    "What you've discovered about yourself and God can begin to change how you trust Him and what you choose."
  ],
  [
    "public/become/index.html",
    "This overview introduces Become. In the Deep Dive, you can explore its teaching and practices in more detail and take time to live them out.",
    "In the Deep Dive, you can explore these teachings and practices in more detail and take time to live them out."
  ],
  [
    "public/join/index.html",
    "This overview introduces Join. The Deep Dive explores how we notice God's work, discover where our desires fit, serve, and walk with people.",
    "The Deep Dive explores how you can notice God's work, discover where your desires fit, serve, and walk with people."
  ]
];

test('all approved editorial corrections appear without stale wording', () => {
  for (const [path, oldText, newText] of edits) {
    const page = readFileSync(new URL(path, root), 'utf8');
    assert.ok(page.includes(newText), path + ': ' + newText);
    assert.ok(!page.includes(oldText), path + ': stale wording ' + oldText);
  }
});
