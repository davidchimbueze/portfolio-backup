'use client';

interface BranchSelectorProps {
  availableBranches: string[];
  selectedBranches: string[];
  onChange: (branches: string[]) => void;
}

export function BranchSelector({
  availableBranches,
  selectedBranches,
  onChange,
}: BranchSelectorProps) {
  const toggleBranch = (branch: string) => {
    if (selectedBranches.includes(branch)) {
      if (selectedBranches.length === 1) return;
      onChange(selectedBranches.filter((b) => b !== branch));
    } else {
      onChange([...selectedBranches, branch]);
    }
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Tracked branches">
      {availableBranches.map((branch) => {
        const checked = selectedBranches.includes(branch);
        return (
          <label
            key={branch}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded border px-3 py-1.5 font-mono text-xs ${
              checked
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-[#232834] bg-[#090b0e] text-gray-400'
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggleBranch(branch)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>{branch}</span>
          </label>
        );
      })}
    </div>
  );
}
