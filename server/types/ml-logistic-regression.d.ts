declare module 'ml-logistic-regression' {
  import { Matrix } from 'ml-matrix';
  
  interface LogisticRegressionOptions {
    learningRate?: number;
    numSteps?: number;
  }
  
  class LogisticRegression {
    weights: Matrix;
    
    constructor(options?: LogisticRegressionOptions);
    
    train(X: Matrix, Y: Matrix): void;
    predict(X: Matrix): number[];
    predictRow(row: number[]): number;
  }
  
  export = LogisticRegression;
}
