// Reuse the actual conversation's model and permissions; never create defaults.
exports.findExistingConfig=async function(rpc,cascadeId,offset){
 const starts=[...new Set([100,500,1500,offset].map(n=>Math.max(0,offset-n)))];
 for(const stepOffset of starts){
  const result=await rpc.getCascadeTrajectorySteps({cascadeId,stepOffset});
  const previous=result.steps?.findLast(step=>step.step?.case==='userInput'&&step.step.value.userConfig)?.step.value;
  if(previous?.userConfig)return previous;
 }
 throw Error('기존 채팅의 모델·권한 설정을 확인하지 못했습니다. 임의 설정으로 보내지 않습니다.');
};
