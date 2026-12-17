#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define TABLE_SIZE 1000003      /* prime number for hashing */
#define MAX_GROUPS 1000001
#define MAX_LEN    20

typedef struct Word {
    char text[MAX_LEN + 1];
    int count;                  /* copies of this word present now */
    struct Group *group;
    struct Word *nextInGroup;
    struct Word *nextInBucket;
} Word;

typedef struct Group {
    char key[MAX_LEN + 1];      /* letters in sorted order */
    int size;                   /* total words in the group */
    int pos;                    /* position in the heap */
    Word *first, *last;
    struct Group *nextInBucket;
} Group;

Word *wordTable[TABLE_SIZE];
Group *groupTable[TABLE_SIZE];
Group *heap[MAX_GROUPS];        /* max-heap; also holds empty groups */
Group *allGroups[MAX_GROUPS];   /* groups in the order they were created */
Group *top[MAX_GROUPS];         /* temporary array for LARGEST_GROUPS */
int heapSize = 0;
int groupCount = 0;

int hash(char *s)
{
    unsigned long h = 0;
    while (*s != '\0') {
        h = h * 31 + *s;
        s++;
    }
    return h % TABLE_SIZE;
}

/* counting sort of the letters: "tea" becomes "aet" */
void makeKey(char *word, char *key)
{
    int count[26] = {0};
    int i, j, k = 0;

    for (i = 0; word[i] != '\0'; i++)
        count[word[i] - 'a']++;
    for (i = 0; i < 26; i++)
        for (j = 0; j < count[i]; j++)
            key[k++] = 'a' + i;
    key[k] = '\0';
}

/* bigger size first; if equal, smaller key first */
int isBetter(Group *a, Group *b)
{
    if (a->size != b->size)
        return a->size > b->size;
    return strcmp(a->key, b->key) < 0;
}

void swapGroups(int i, int j)
{
    Group *temp = heap[i];
    heap[i] = heap[j];
    heap[j] = temp;
    heap[i]->pos = i;
    heap[j]->pos = j;
}

void moveUp(int i)
{
    while (i > 0 && isBetter(heap[i], heap[(i - 1) / 2])) {
        swapGroups(i, (i - 1) / 2);
        i = (i - 1) / 2;
    }
}

void moveDown(int i)
{
    while (2 * i + 1 < heapSize) {
        int child = 2 * i + 1;

        if (child + 1 < heapSize && isBetter(heap[child + 1], heap[child]))
            child++;
        if (!isBetter(heap[child], heap[i]))
            break;
        swapGroups(i, child);
        i = child;
    }
}

Word *findWord(char *text)
{
    Word *w = wordTable[hash(text)];
    while (w != NULL && strcmp(w->text, text) != 0)
        w = w->nextInBucket;
    return w;
}

Group *findOrCreateGroup(char *key)
{
    int h = hash(key);
    Group *g = groupTable[h];

    while (g != NULL && strcmp(g->key, key) != 0)
        g = g->nextInBucket;

    if (g == NULL) {
        g = malloc(sizeof(Group));
        strcpy(g->key, key);
        g->size = 0;
        g->first = g->last = NULL;
        g->nextInBucket = groupTable[h];
        groupTable[h] = g;

        allGroups[groupCount++] = g;
        g->pos = heapSize;
        heap[heapSize++] = g;
    }
    return g;
}

void addWord(char *text)
{
    Word *w = findWord(text);

    if (w == NULL) {
        char key[MAX_LEN + 1];
        int h = hash(text);

        makeKey(text, key);
        w = malloc(sizeof(Word));
        strcpy(w->text, text);
        w->count = 0;
        w->group = findOrCreateGroup(key);
        w->nextInGroup = NULL;
        w->nextInBucket = wordTable[h];
        wordTable[h] = w;

        if (w->group->first == NULL)
            w->group->first = w;
        else
            w->group->last->nextInGroup = w;
        w->group->last = w;
    }
    w->count++;
    w->group->size++;
    moveUp(w->group->pos);
}

void removeWord(char *text)
{
    Word *w = findWord(text);

    if (w == NULL || w->count == 0)     /* nothing to remove */
        return;
    w->count--;
    w->group->size--;
    moveDown(w->group->pos);
}

/* prints ["eat", "tea", "ate"] */
void printMembers(Group *g)
{
    Word *w;
    int i, printed = 0;

    printf("[");
    for (w = g->first; w != NULL; w = w->nextInGroup) {
        for (i = 0; i < w->count; i++) {
            printf("%s\"%s\"", printed ? ", " : "", w->text);
            printed = 1;
        }
    }
    printf("]");
}

void getGroup(char *text)
{
    Word *w = findWord(text);

    if (w == NULL || w->count == 0)
        printf("[]");
    else
        printMembers(w->group);
    printf("\n");
}

void largestGroups(int k)
{
    int i, n = 0;

    /* take out the k largest groups; empty groups are ignored */
    while (n < k && heapSize > 0 && heap[0]->size > 0) {
        top[n++] = heap[0];
        heapSize--;
        swapGroups(0, heapSize);
        moveDown(0);
    }

    printf("LARGEST_GROUPS(%d): [", k);
    for (i = 0; i < n; i++)
        printf("%s(\"%s\", %d)", i ? ", " : "", top[i]->key, top[i]->size);
    printf("]\n");

    /* put them back into the heap */
    for (i = 0; i < n; i++) {
        heap[heapSize] = top[i];
        top[i]->pos = heapSize;
        heapSize++;
        moveUp(heapSize - 1);
    }
}

void printAllGroups(void)
{
    int i;
    for (i = 0; i < groupCount; i++) {
        if (allGroups[i]->size > 0) {
            printMembers(allGroups[i]);
            printf("  (canonical key: \"%s\")\n", allGroups[i]->key);
        }
    }
}

/* 1 to 20 lowercase letters */
int isValid(char *word)
{
    int i;
    for (i = 0; word[i] != '\0'; i++)
        if (i >= MAX_LEN || word[i] < 'a' || word[i] > 'z')
            return 0;
    return i > 0;
}

int main()
{
    char line[200], command[32], arg[64];
    int i, queried = 0;

    while (fgets(line, sizeof(line), stdin) != NULL) {
        /* so that ADD "eat" and ADD eat both work */
        for (i = 0; line[i] != '\0'; i++)
            if (line[i] == '"' || line[i] == '(' || line[i] == ')')
                line[i] = ' ';

        arg[0] = '\0';
        if (sscanf(line, "%31s %63s", command, arg) < 1)
            continue;
        if (strcmp(command, "EXIT") == 0)
            break;

        if (strcmp(command, "LARGEST_GROUPS") == 0) {
            largestGroups(atoi(arg));
            queried = 1;
        } else if (isValid(arg)) {
            if (strcmp(command, "ADD") == 0) {
                addWord(arg);
            } else if (strcmp(command, "REMOVE") == 0) {
                removeWord(arg);
            } else if (strcmp(command, "GET_GROUP") == 0) {
                getGroup(arg);
                queried = 1;
            }
        }
    }

    /* if no query was asked, show the final grouping */
    if (!queried)
        printAllGroups();
    return 0;
}
