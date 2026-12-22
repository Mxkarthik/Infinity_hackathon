const { createHash } = require("node:crypto");
const { ProviderError } = require("./tomtomClient");

function geometryId(coordinates) {
  return "tt-" + createHash("sha256").update(JSON.stringify(coordinates)).digest("hex");
}

// Sum the actual road polyline, not endpoint straight-line distance.
function distanceMetres(a,b) {
  const rad = Math.PI / 180;
  const dLat=(b[1]-a[1])*rad, dLon=(b[0]-a[0])*rad;
  const h=Math.sin(dLat/2)**2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLon/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1, h)));
}

function routeGeometry(legs, sections = []) {
  const coordinates = [];
  const indices = [];
  for (const { points } of legs) {
    for (const { longitude, latitude } of points) {
      const last = coordinates.at(-1);
      if (!last || last[0] !== longitude || last[1] !== latitude) coordinates.push([longitude, latitude]);
      indices.push(coordinates.length - 1);
    }
  }
  if (coordinates.length < 2) throw new ProviderError("TOMTOM_INVALID_RESPONSE");
  const routeId = geometryId(coordinates);
  const tollSections = sections.filter(s => ["TOLL", "TOLL_VIGNETTE"].includes(s.sectionType))
    .map(s => ({ type: s.sectionType, start: indices[s.startPointIndex], end: indices[s.endPointIndex] }));
  const cumulative=[0];
  for(let i=1;i<coordinates.length;i++) cumulative.push(cumulative[i-1]+distanceMetres(coordinates[i-1],coordinates[i]));
  const trafficSegments = sections.flatMap(s => {
    if(s.sectionType!=="TRAFFIC") return [];
    const start=indices[s.startPointIndex], end=indices[s.endPointIndex];
    if(!Number.isInteger(start)||!Number.isInteger(end)||end<=start) return [];
    const speed=s.effectiveSpeedInKmh, delay=s.delayInSeconds;
    // Estimated ratio = free-flow time / effective time for this actual section.
    const distance=cumulative[end]-cumulative[start];
    const seconds=typeof speed==='number' && speed>0 ? distance/(speed/3.6) : NaN;
    const ratio=typeof delay==='number' && delay>=0 && seconds>0 && delay<seconds
      ? 1-delay/seconds : null;
    return [{start,end,speedRatio:ratio}];
  });
  const restrictedSections=sections.filter(s=>s.sectionType==="TRAVEL_MODE" && s.travelMode!=="truck").map(s=>{
    const start=indices[s.startPointIndex],end=indices[s.endPointIndex];
    const length=Number.isInteger(start)&&Number.isInteger(end)?cumulative[end]-cumulative[start]:Infinity;
    return {start,end,travelMode:s.travelMode,endpointConnector:length<=1000&&(start===0||end===coordinates.length-1)};
  });
  return { restrictedSections, routeId, routeGeometry: { type: "LineString", coordinates }, tollSections, trafficSegments };
}

// Require the entire route edge to align closely with one returned flow polyline.
// No coloring of adjacent edges merely because a sample point was nearby.
function matchFlow(route, response) {
  const f=response?.data?.flowSegmentData;
  if (!f || !Number.isFinite(f.currentSpeed) || f.currentSpeed<0 || !Number.isFinite(f.freeFlowSpeed) ||
      f.freeFlowSpeed<=0 || !Number.isFinite(f.confidence) || f.confidence<0.5) return [];
  const raw=f.coordinates?.coordinate;
  if(!Array.isArray(raw))return [];
  const line=raw.map(p=>[p?.longitude,p?.latitude]);
  if(!Array.isArray(line)||line.length<2||!line.every(p=>p.every(Number.isFinite))) return [];
  const points=route.routeGeometry.coordinates;
  const cumulative=[0];
  for(let i=1;i<points.length;i++) cumulative.push(cumulative[i-1]+distanceMetres(points[i-1],points[i]));
  const project=(p,a,b)=>{
    const scale=Math.cos(a[1]*Math.PI/180), x=(b[0]-a[0])*scale,y=b[1]-a[1];
    const px=(p[0]-a[0])*scale,py=p[1]-a[1],den=x*x+y*y;
    if(!den)return {dist:Infinity,t:0};
    const t=Math.max(0,Math.min(1,(px*x+py*y)/den));
    return {dist:Math.hypot(px-t*x,py-t*y)*111195,t};
  };
  const nearest=p=>{
    let best={dist:Infinity,position:0};
    for(let j=0;j<line.length-1;j++) {
      const q=project(p,line[j],line[j+1]);
      if(q.dist<best.dist)best={dist:q.dist,position:j+q.t};
    }
    return best;
  };
  const matched=[];
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1];
    const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const q=nearest(a),r=nearest(b),mid=nearest(m);
    // Directional ordering, endpoint+midpoint proximity, and nonzero progression.
    if(q.dist>20||r.dist>20||mid.dist>20||r.position<=q.position||mid.position<q.position||mid.position>r.position)continue;
    const fraction=cumulative[i]/cumulative.at(-1);
    matched.push({start:i,end:i+1,speedRatio:Math.min(1,f.currentSpeed/f.freeFlowSpeed),
      source:"tomtom_flow",kind:"observed",retrievedAtIso:response.retrievedAtIso,
      estimatedReachTimeIso:new Date(Date.parse(route.departureTimeIso)+fraction*route.travelDurationMinutes*60000).toISOString(),
      currentSpeedKmh:f.currentSpeed,freeFlowSpeedKmh:f.freeFlowSpeed,confidence:f.confidence});
  }
  return matched;
}
function sampleRoute(route,count=4){
  const p=route.routeGeometry.coordinates,c=[0];
  for(let i=1;i<p.length;i++)c.push(c[i-1]+distanceMetres(p[i-1],p[i]));
  return Array.from({length:count},(_,i)=>{
    const target=c.at(-1)*(i+0.5)/count;
    let j=1;while(j<c.length-1&&c[j]<target)j++;
    const t=(target-c[j-1])/(c[j]-c[j-1]||1);
    return [p[j-1][0]+t*(p[j][0]-p[j-1][0]),p[j-1][1]+t*(p[j][1]-p[j-1][1])];
  });
}
module.exports = { routeGeometry, geometryId, matchFlow, sampleRoute };
