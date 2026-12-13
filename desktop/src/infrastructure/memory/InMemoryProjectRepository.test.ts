import { describeProjectRepositoryContract } from '../projectRepositoryContract';
import { InMemoryProjectRepository } from './InMemoryProjectRepository';

describeProjectRepositoryContract('em memória', (now) => new InMemoryProjectRepository(now));
