import {EventEmitter} from 'node:events';
export const communityEvents=new EventEmitter();
export function communityChanged(scope:'feed'|'room'|'profile',room?:string){communityEvents.emit('changed',{type:'community',scope,room})}
