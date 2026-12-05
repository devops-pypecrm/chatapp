module.exports = {
  LANGUAGES: ['Hindi','Telugu','Tamil','Punjabi','Odia','Bengali','Marathi','Malayalam','Gujarati','Bhojpuri','Rajasthani','Haryanvi','Kannada','Assamese'],
  COIN_PACKS: [
    { id: 'p165000', coins: 165000, inr: 29999, mrp: 49999, off: 40 }, { id: 'p100000', coins: 100000, inr: 17999, mrp: 29999, off: 40 }, { id: 'p66000', coins: 66000, inr: 11999, mrp: 19999, off: 40 },
    { id: 'p33000', coins: 33000, inr: 5999, mrp: 9999, off: 40, popular: true }, { id: 'p15000', coins: 15000, inr: 3000, mrp: 4999, off: 40 }, { id: 'p5500', coins: 5500, inr: 1199, mrp: 1999, off: 40 },
    { id: 'p2500', coins: 2500, inr: 599, mrp: 999, off: 40 }, { id: 'p1200', coins: 1200, inr: 299, mrp: 499, off: 40 }, { id: 'p440', coins: 440, inr: 119, mrp: 199, off: 40 },
    { id: 'p200', coins: 200, inr: 69, mrp: 99, off: 30 }, { id: 'p90', coins: 90, inr: 49 }, { id: 'p40', coins: 40, inr: 25 }],
  DAILY_COINS: 25,
  GIFTS: [{ id: 'rose', name: 'Rose', coins: 5, emoji: '🌹' }, { id: 'heart', name: 'Heart', coins: 10, emoji: '💖' }, { id: 'rocket', name: 'Rocket', coins: 100, emoji: '🚀' }, { id: 'crown', name: 'Crown', coins: 500, emoji: '👑' }],
  PLATFORM_CUT: 0.4,        // platform keeps 40%
  COINS_TO_DIAMONDS: 1,     // 1 coin gifted -> (1 - cut) diamonds
  DIAMOND_INR: 0.1,         // 1 diamond = INR 0.10 (placeholder)
  MIN_PAYOUT_INR: 100,
  DEMO_OTP: '123456',       // MOCK: replace with real SMS OTP provider
  ICEBREAKERS: ['Favourite street food?', 'Hobby you can talk about for an hour?', 'What did you study?', 'Best cricket memory?', 'Dream travel place?'],
  WORDS: { Hindi: ['Sholay', 'Chai', 'Cricket', 'Auto'], Tamil: ['Idli', 'Rajini', 'Beach'], Malayalam: ['Onam', 'Boat race', 'Banana chips'], English: ['Elephant', 'Cycling', 'Train'] },
  PRICES: { audio: 30, video: 90, chatCoins: 10, chatMsgs: 4, chat: '10 / 4 msg' }, // coins: per started minute for calls; per block of chatMsgs messages once users are friends. Making Rooms are FREE.
  DEMO_PERSONAS: [['Meera','Hindi','🧕'],['Anu','Malayalam','👩‍🎤'],['Kavya','Kannada','🧑‍🎨'],['Riya','Bengali','👩‍💻'],['Sana','Hindi','🧑‍🚀'],['Divya','Tamil','👩‍🏫'],['Pihu','Odia','🦄'],['Nisha','Telugu','🎧'],['Simran','Punjabi','🌻'],['Aarav','Hindi','🏏'],['Ishita','Marathi','🎨'],['Joel','Malayalam','🎸']],
  DEMO_MAKING: [{ name: 'Rohith', language: 'Malayalam', avatar: '🧔', rating: 4.71 }, { name: 'Solo', language: 'Malayalam', avatar: '😎', rating: 4.58 }, { name: 'Vikram', language: 'Malayalam', avatar: '🕶️', rating: 4.44 }, { name: 'Thamara', language: 'Malayalam', avatar: '👩', rating: 4.77 }, { name: 'Arjun', language: 'Hindi', avatar: '🧑‍🎤', rating: 4.62 }, { name: 'Nila', language: 'Tamil', avatar: '👩‍🎤', rating: 4.8 }],
  BAD_WORDS: ['abuse1', 'abuse2', 'nudity'], // MOCK moderation list
};
