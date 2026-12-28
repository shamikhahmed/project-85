/** Exercise name → 3D movement. First match wins, so the specific ones come first. No 3D code here. */
import type { Move3DId } from './poses';

const RULES: [RegExp, Move3DId][] = [
  [/squash|ghosting|drives|volley|serve/, 'squash'],
  [/calf|calves/, 'calfRaise'],
  [/leg extension|sissy/, 'legExtension'],
  [/leg curl|nordic|glute.?ham|ham(string)? curl/, 'legCurl'],
  [/hip thrust|glute bridge|bridge/, 'hipThrust'],
  [/romanian|deadlift|rdl|good morning|pull.?through|back extension|hyperextension|swing/, 'hinge'],
  [/lunge|split squat|step.?up/, 'lunge'],
  [/leg press|hack squat/, 'legPress'],
  [/squat/, 'squat'],
  [/farmer|carry|walk|treadmill|march|run|bike|cycl|stair|elliptical/, 'walk'],
  [/face pull/, 'facePull'],
  [/rear delt|reverse (fly|pec)|pull.?apart/, 'reverseFly'],
  [/(cable|lean).*lateral/, 'cableLateral'],
  [/lateral raise|side raise/, 'lateralRaise'],
  [/front raise|y.?raise/, 'frontRaise'],
  [/shoulder press|overhead press|military|arnold|landmine press/, 'overheadPress'],
  [/pec deck|machine fly/, 'pecDeck'],
  [/fly|crossover/, 'fly'],
  [/incline.*machine|machine.*incline/, 'chestMachine'],
  [/skull|lying.*(tricep|extension)|jm press/, 'skullCrusher'],
  [/overhead.*(tricep|extension|cable)|french press/, 'overheadExtension'],
  [/push.?down|kickback|tricep.*extension/, 'pushdown'],
  [/straight.?arm|pullover/, 'straightArm'],
  [/pull.?up|chin.?up/, 'pullUp'],
  [/pulldown/, 'pulldown'],
  [/chest.?supported|machine row|row machine|seal row/, 'chestRow'],
  [/(bent|dumbbell|db|barbell|one.?arm|single.?arm|kroc|pendlay|t.?bar|smith).*row/, 'bentRow'],
  [/row|pull.*neutral/, 'row'],
  [/shrug/, 'shrug'],
  [/hammer|brachialis|reverse.*curl/, 'hammerCurl'],
  [/incline.*curl/, 'inclineCurl'],
  [/(barbell|ez|preacher|smith|drag).*curl/, 'barbellCurl'],
  [/(cable|bayesian).*curl/, 'cableCurl'],
  [/curl/, 'curl'],
  [/push.?up/, 'pushUp'],
  [/dip/, 'dip'],
  [/incline.*(press|bench|push)|smith incline|low.?to.?high/, 'inclinePress'],
  [/(machine|decline).*press|press machine|chest press|hammer strength/, 'chestMachine'],
  [/(dumbbell|db|floor).*(press|bench)/, 'dumbbellPress'],
  [/bench|press/, 'benchPress'],
  [/plank|dead bug|hollow|vacuum/, 'plank'],
  [/hang.*(knee|leg)|knee raise|captain/, 'kneeRaise'],
  [/leg raise|reverse crunch|leg lift|flutter/, 'legRaise'],
  [/twist|woodchop|pallof|rotation|oblique|side bend/, 'twist'],
  [/cable crunch|rollout/, 'crunch'],
  [/crunch|sit.?up/, 'floorCrunch'],
];

export function move3dFor(name: string): Move3DId | null {
  const n = name.toLowerCase();
  // Wrist and hip machines have no figure of their own yet.
  if (/wrist|finger|neck|abduct|adduct/.test(n)) return null;
  return RULES.find(([re]) => re.test(n))?.[1] ?? null;
}
export const stillOf = (id: Move3DId) => `${import.meta.env.BASE_URL}moves/${id}.webp`;
