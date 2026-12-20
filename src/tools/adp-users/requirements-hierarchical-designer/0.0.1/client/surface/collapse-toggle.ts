export interface CollapseToggleProps {
  collapsed: boolean;
  /** The text that names the node, read out with the toggle. */
  title: string;
  onToggle: () => void;
}
