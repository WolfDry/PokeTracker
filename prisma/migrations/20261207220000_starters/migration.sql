-- CreateTable
CREATE TABLE "VersionGroupStarter" (
    "versionGroupId" INTEGER NOT NULL,
    "speciesId" INTEGER NOT NULL,
    "choice" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "VersionGroupStarter_pkey" PRIMARY KEY ("versionGroupId","speciesId")
);

-- AddForeignKey
ALTER TABLE "VersionGroupStarter" ADD CONSTRAINT "VersionGroupStarter_versionGroupId_fkey" FOREIGN KEY ("versionGroupId") REFERENCES "VersionGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VersionGroupStarter" ADD CONSTRAINT "VersionGroupStarter_speciesId_fkey" FOREIGN KEY ("speciesId") REFERENCES "Species"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
