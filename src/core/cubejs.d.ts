declare module 'cubejs' {
  interface CubeInstance { solve(maxDepth?: number): string; asString(): string; move(alg: string): CubeInstance }
  interface CubeStatic {
    new (): CubeInstance;
    initSolver(): void;
    fromString(s: string): CubeInstance;
    random(): CubeInstance;
    scramble(): string;
    inverse(alg: string): string;
  }
  const Cube: CubeStatic;
  export default Cube;
}
