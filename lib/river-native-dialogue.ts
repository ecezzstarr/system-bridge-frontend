import {riverProcedure} from './flame-procedures'
import {flameOrdinaryReply} from './personal-flame'
import {knownEverydayReply} from './flame-personal-conversation'

/** Same pure classification on the phone and on the authenticated server.
 * No model, history or account records are used to decide the native charge.
 * River remains a guidance Flame, never an operational authority. */
export function riverNativeReply(message:string):string|null{
 return riverProcedure(message)??flameOrdinaryReply(message,'River')??knownEverydayReply(message)
}
