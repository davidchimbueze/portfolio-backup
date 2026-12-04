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
      if (selectedBranches.length === 1) return; // Require at least 1 tracked branch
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
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${
              checked
                ? 'border-blue-700 bg-blue-50 text-blue-900'
                : 'border-gray-300 bg-white text-gray-700'
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggleBranch(branch)}
              className="h-4 w-4"
            />
            <span>{branch}</span>
          </label>
        );
      })}
    </div>
  );
}
