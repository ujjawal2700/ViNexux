import {expect,jest} from '@jest/globals';
import path from 'node:path';
import {legacyBackendTest} from './legacyOperations.js';
// Only archived POS/report API contracts run with restored flags. Manual-order
// and pause-guard tests continue to exercise the actual shipped configuration.
if(legacyBackendTest(path.basename(expect.getState().testPath||''))){
 jest.unstable_mockModule('../../shared/operationsAvailability.js',()=>({POS_ENABLED:true,LEDGER_ENABLED:true,isPausedOperationsPath:()=>false}));
}
