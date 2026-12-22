/* What each function of the Rust project's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it; those of
   its package and its dependencies are library-rust's. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import { packageMeta } from '../../../../../libraries/library-rust/0.0.1/public';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  ...packageMeta,
  take_from_workspace: {
    title: 'Take a field of a Rust package from its workspace',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it where the workspace has the field among those its crates share, so that every crate has the same version or edition.',
    examples: [{ field: 'version' }],
  },
  set_feature: {
    title: 'Add or change a feature of a Rust package',
    effect: { does: 'changes', repeatable: true },
    examples: [{ feature: 'default', enables: ['text'] }],
  },
  remove_feature: { title: 'Remove a feature of a Rust package', effect: { does: 'removes' } },
};
