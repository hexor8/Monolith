// Sleep is opt-in and fail-closed. A prompt alone cannot establish that work ended.
function canSleep(p,m,now=Date.now(),delay=0) {
  if(p.spec.kind!=="claude" || !p.spec.sessionId || !p.pid || !p.finished ||
     p.state!=="waiting" || !p.idleConfirmed || p.needsInput || p.limitShown || p.interrupted ||
     p.backgroundRisk || p.sending || p.dispatching || p.team || m.id===p.uid ||
     m.jobs.has(p.uid) || m.pending.has(p.uid) || m.draft(p) ||
     m.mail.some(x=>x.id===p.uid || x.to===p.uid) || m.inbox.some(x=>x.id===p.uid))return false;
  return now-Math.max(p.lastActivity,p.lastTyped||0)>=delay && m.prompt(p);
}
if(typeof module!=="undefined")module.exports=canSleep;
