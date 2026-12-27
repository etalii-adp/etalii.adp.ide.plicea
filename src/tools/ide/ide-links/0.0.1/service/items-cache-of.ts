/* Where the index is kept between two starts. */

/** Where the index of a project is kept: in the data folder of the program, outside every repository. */
export const itemsCacheOf = (projectId: string): string => `items/${projectId}.json`;
