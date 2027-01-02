import {deriveFormationDesign} from './file-folder-formation-engine'
import type {GeneratedPartProposal} from './file-folder-generative-formation'
export async function analyzeClientFormation(proposal:GeneratedPartProposal){
 return {design:deriveFormationDesign(proposal),source:'local' as const}
}
