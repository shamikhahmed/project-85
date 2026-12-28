/** First-open app tour (re-open from Settings). */
export interface TourSlide {
  icon: string;
  title: string;
  body: string;
}

export const TOUR_SLIDES: TourSlide[] = [
  { icon: '🎯', title: 'Three rings', body: 'Recovery, Sleep and Load. Tap one to see what is behind it. Under them is the one thing to do next.' },
  { icon: '➕', title: 'The plus button', body: 'Food, water, weight and sleep from any screen. A blank stays blank; nothing is made up.' },
  { icon: '🏋️', title: 'Every set counts', body: 'Start opens your workout with last time beside each set. Tick it, and the rest timer starts by itself. Machine busy? Tap the arrows to swap.' },
  { icon: '🎾', title: 'Squash, live', body: 'Tap your half when you win the rally and theirs when they do. The serve, games and stats look after themselves.' },
  { icon: '🔗', title: 'One place for everything', body: 'Link your band and apps once in More, Your data. A walk seen by three apps still counts once.' },
];
