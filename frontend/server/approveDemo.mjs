// Local OS access is required. Only approve a challenge displayed in your own browser.
import { mkdirSync, writeFileSync } from 'node:fs';
const challenge = process.argv[2];
if (!/^[a-f0-9]{24}$/.test(challenge ?? '')) throw new Error('Expected the 24-character browser challenge');
const dir = new URL('../../backend/.local-demo/', import.meta.url);
mkdirSync(dir,{recursive:true,mode:0o700});
writeFileSync(new URL('approve-'+challenge,dir),'approved',{flag:'wx',mode:0o600});
console.log('Approval recorded. Retry the pending operation in the same browser.');
