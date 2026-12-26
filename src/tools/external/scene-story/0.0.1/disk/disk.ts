/* The file of a Scene Story: one `<name>.adp` in YAML that says what the document is and holds it. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyStory, type StoryDocument } from '../document';

export const form = yamlForm<StoryDocument>({ identified: true, empty: emptyStory });
