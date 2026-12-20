/* A Jupyter notebook, as its tool reads it: the text of its .ipynb file, as it is (nbformat's JSON), which
   format/model.ts reads into its cells and outputs whenever it is shown or checked, and format/edit.ts changes by
   splices, so that what Jupyter or another program wrote stays as it was. */
export interface NotebookBox {
  text: string;
}
