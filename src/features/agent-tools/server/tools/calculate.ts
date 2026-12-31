import 'server-only';
import { calculate } from '@/features/agent-tools/lib/calculator';
import type { ToolExecutor } from '@/features/agent-tools/model';

/** 정해진 산식 계산기(`lib/calculator.ts`). 입출력이 없고 받은 숫자만 쓴다. */
export const calculateTool: ToolExecutor = async args => calculate(args);
