import {createHash} from 'node:crypto';
export function portraitPrompt(seed:string,age:number,position:string){
 const h=createHash('sha256').update(seed).digest();
 const pick=(i:number,choices:string[])=>choices[h[i]%choices.length];
 return 'Square premium sports management game portrait of one entirely fictional athlete, age '+Math.max(16,Math.min(50,Math.floor(age)))+', role '+position.replace(/[^A-Za-z0-9 -]/g,'').slice(0,24)+'. '+[
 pick(0,['deep brown skin','medium brown skin','olive skin','light freckled skin','tan skin']),
 pick(1,['short curly black hair','close cropped dark hair','wavy brown hair','short blond hair','shaved head']),
 age>=20?pick(2,['clean shaven','subtle stubble','neat short beard','clean shaven']):'clean shaven',
 pick(3,['angular jaw','round face','oval face','strong cheekbones']),
 pick(4,['dark brown eyes','hazel eyes','grey eyes','green eyes']),
 pick(5,['wide nose','straight nose','rounded nose','narrow nose'])
 ].join(', ')+'. Neutral unbranded dark sports jersey, realistic skin and hair, centered shoulders-up professional studio photo, consistent soft light and dark blue background. No logos, no text, no resemblance to a real athlete.';
}
