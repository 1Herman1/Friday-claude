// ps command text is not shell-quoted: match the known executable prefix,
// including spaces, rather than splitting it into guessed argv tokens.
export function attestPrivateRoot(lines,{executable,profile}){
 const commands=lines.map(line=>line.trim().replace(/^\d+\s+/,''));
 const roots=commands.filter(command=>!/(?:^|\s)--type(?:=|\s|$)/.test(command));
 if(roots.length!==1)throw Error('hidden private playback root not proven');
 const root=roots[0];
 const profiles=[...root.matchAll(/(?:^|\s)--user-data-dir=/g)];
 const value=profiles.length===1?root.slice(profiles[0].index+profiles[0][0].length):'';
 // Compare the full known path; ps does not quote spaces in argument values.
 const profileMatches=value.startsWith(profile)&&/^(?:$|\s+--)/.test(value.slice(profile.length));
 if(!root.startsWith(executable+' ')||!/(?:^|\s)--headless(?:=new|=old)?(?=\s|$)/.test(root)||profiles.length!==1||!profileMatches)throw Error('hidden private playback root executable/headless/profile not proven');
}
