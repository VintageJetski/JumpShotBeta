/**
 * Training Status Tracking System
 * Manages async ML model training status, progress, and results
 */

export interface TrainingStatus {
  jobId: string;
  status: 'running' | 'completed' | 'failed';
  progress: number; // 0-100
  currentStep: string;
  startedAt: string;
  completedAt?: string;
  error?: string;
  result?: {
    accuracy: number;
    brierScore: number;
    logLoss: number;
    rocAuc: number;
    validationSamples: number;
    trainingSamples: number;
    featureCount: number;
    trainedAt: string;
    eventFilter: string;
  };
}

/**
 * In-memory training status store
 * In production, this should be Redis or a database
 */
class TrainingStatusStore {
  private statuses: Map<string, TrainingStatus> = new Map();
  private currentJobId: string | null = null;

  /**
   * Start a new training job
   */
  startJob(eventFilter: string = 'All Events'): string {
    const jobId = `train_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const status: TrainingStatus = {
      jobId,
      status: 'running',
      progress: 0,
      currentStep: 'Initializing training...',
      startedAt: new Date().toISOString()
    };

    this.statuses.set(jobId, status);
    this.currentJobId = jobId;
    
    console.log(`🎓 Started training job: ${jobId}`);
    return jobId;
  }

  /**
   * Update training progress
   */
  updateProgress(jobId: string, progress: number, currentStep: string): void {
    const status = this.statuses.get(jobId);
    if (!status) {
      console.warn(`⚠️  Training job ${jobId} not found`);
      return;
    }

    status.progress = Math.min(100, Math.max(0, progress));
    status.currentStep = currentStep;
    this.statuses.set(jobId, status);
  }

  /**
   * Mark training as completed successfully
   */
  completeJob(
    jobId: string,
    result: TrainingStatus['result']
  ): void {
    const status = this.statuses.get(jobId);
    if (!status) {
      console.warn(`⚠️  Training job ${jobId} not found`);
      return;
    }

    status.status = 'completed';
    status.progress = 100;
    status.currentStep = 'Training completed successfully';
    status.completedAt = new Date().toISOString();
    status.result = result;
    this.statuses.set(jobId, status);
    
    console.log(`✅ Training job ${jobId} completed`);
    
    // Clear current job if it's this one
    if (this.currentJobId === jobId) {
      this.currentJobId = null;
    }
  }

  /**
   * Mark training as failed
   */
  failJob(jobId: string, error: string): void {
    const status = this.statuses.get(jobId);
    if (!status) {
      console.warn(`⚠️  Training job ${jobId} not found`);
      return;
    }

    status.status = 'failed';
    status.currentStep = 'Training failed';
    status.completedAt = new Date().toISOString();
    status.error = error;
    this.statuses.set(jobId, status);
    
    console.error(`❌ Training job ${jobId} failed: ${error}`);
    
    // Clear current job if it's this one
    if (this.currentJobId === jobId) {
      this.currentJobId = null;
    }
  }

  /**
   * Get training status by job ID
   */
  getStatus(jobId: string): TrainingStatus | null {
    return this.statuses.get(jobId) || null;
  }

  /**
   * Get current training job status
   */
  getCurrentStatus(): TrainingStatus | null {
    if (!this.currentJobId) {
      return null;
    }
    return this.statuses.get(this.currentJobId) || null;
  }

  /**
   * Check if training is currently running
   */
  isTrainingRunning(): boolean {
    return this.currentJobId !== null;
  }

  /**
   * Get all training statuses (for debugging)
   */
  getAllStatuses(): TrainingStatus[] {
    return Array.from(this.statuses.values());
  }

  /**
   * Clean up old completed/failed jobs (keep last 10)
   */
  cleanup(): void {
    const allStatuses = Array.from(this.statuses.entries());
    const finishedJobs = allStatuses.filter(([_, status]) => 
      status.status === 'completed' || status.status === 'failed'
    );

    if (finishedJobs.length > 10) {
      // Sort by completion time, oldest first
      finishedJobs.sort((a, b) => {
        const timeA = a[1].completedAt || a[1].startedAt;
        const timeB = b[1].completedAt || b[1].startedAt;
        return timeA.localeCompare(timeB);
      });

      // Remove oldest jobs, keeping last 10
      const toRemove = finishedJobs.slice(0, -10);
      toRemove.forEach(([jobId]) => {
        this.statuses.delete(jobId);
        console.log(`🧹 Cleaned up old training job: ${jobId}`);
      });
    }
  }
}

// Export singleton instance
export const trainingStatusStore = new TrainingStatusStore();
